import base64
import io
import pathlib
import re
import threading
from datetime import date, datetime

import jinja2
from PIL import Image
from pypdf import PdfReader, PdfWriter
from weasyprint import HTML

from core.calculations import calculate_employee_experience
from core.models import InstitutionSettings
from employees.models import Employee
from .models import (
    DeclarationTemplateConfig,
    EmployeeDeclarationProfile,
)

ALLOWED_FORMS = ("faculty", "faculty_sr_tutor", "resident_sr")
TEMPLATE_DIR = pathlib.Path(__file__).resolve().parent / "templates"
_RENDER_SEMAPHORE = threading.Semaphore(2)
MAX_PHOTO_BYTES = 2 * 1024 * 1024  # 2 MB


def _fmt_date(val) -> str:
    if val is None or val == "":
        return "__/__/____"
    if isinstance(val, (date, datetime)):
        return val.strftime("%d/%m/%Y")
    s = str(val).strip()
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})$", s)
    if m:
        return f"{m.group(3)}/{m.group(2)}/{m.group(1)}"
    return s


_JINJA_ENV = jinja2.Environment(
    loader=jinja2.FileSystemLoader(str(TEMPLATE_DIR)),
    autoescape=True,
)
_JINJA_ENV.filters["fmt_date"] = _fmt_date


def _safe_url_fetcher(url: str, timeout: int = 5, ssl_context=None):
    """Block all external HTTP/HTTPS/file URLs; allow only validated inline PNG/JPEG data URIs."""
    if isinstance(url, str) and (
        url.startswith("data:image/png;base64,") or url.startswith("data:image/jpeg;base64,")
    ):
        header, b64 = url.split(",", 1)
        mime = "image/png" if "image/png" in header else "image/jpeg"
        from weasyprint.urls import URLFetcherResponse

        return URLFetcherResponse(url, body=base64.b64decode(b64, validate=True), headers={"Content-Type": mime})
    raise ValueError("External or filesystem URL fetching is blocked for declaration rendering.")


def suggest_form_for_designation(designation_title: str | None) -> str:
    t = (designation_title or "").lower()
    if "senior resident" in t or "resident" in t:
        return "resident_sr"
    if "tutor" in t or "demonstrator" in t:
        return "faculty_sr_tutor"
    return "faculty"


def compute_age(dob: date | None, as_of: date) -> int | None:
    if not dob or dob > as_of:
        return None
    years = as_of.year - dob.year
    if (as_of.month, as_of.day) < (dob.month, dob.day):
        years -= 1
    return max(0, years)


def _merge_intervals(intervals: list[tuple[date, date]]) -> list[tuple[date, date]]:
    if not intervals:
        return []
    sorted_iv = sorted(intervals, key=lambda x: x[0])
    merged = [sorted_iv[0]]
    for s, e in sorted_iv[1:]:
        prev_s, prev_e = merged[-1]
        if s <= prev_e:
            merged[-1] = (prev_s, max(prev_e, e))
        else:
            merged.append((s, e))
    return merged


def _duration_from_intervals(intervals: list[tuple[date, date]]) -> tuple[int, int]:
    merged = _merge_intervals(intervals)
    total_months = 0
    for s, e in merged:
        exp = calculate_employee_experience(s, as_of=e)
        total_months += exp["total_months"]
    return total_months // 12, total_months % 12


def _load_validated_photo_data_uri(profile: EmployeeDeclarationProfile | None) -> str:
    if not profile or not profile.photo:
        return ""
    try:
        with profile.photo.open("rb") as f:
            raw = f.read(MAX_PHOTO_BYTES + 1)
        if len(raw) > MAX_PHOTO_BYTES:
            return ""
        img = Image.open(io.BytesIO(raw))
        fmt = (img.format or "").upper()
        if fmt not in ("PNG", "JPEG"):
            return ""
        mime = "image/png" if fmt == "PNG" else "image/jpeg"
        return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"
    except Exception:
        return ""


def _build_salary_month_rows(financial_year: str, salary_dict: dict) -> list[dict]:
    fy_start = None
    m = re.match(r"^(\d{4})[-–]", (financial_year or "").strip())
    if m:
        fy_start = int(m.group(1))
    months = [
        ("apr", "April"), ("may", "May"), ("jun", "June"),
        ("jul", "July"), ("aug", "August"), ("sep", "September"),
        ("oct", "October"), ("nov", "November"), ("dec", "December"),
        ("jan", "January"), ("feb", "February"), ("mar", "March"),
    ]
    rows = []
    for idx, (key, name) in enumerate(months, start=1):
        entry = (salary_dict or {}).get(key) or {}
        if fy_start is not None:
            yr = fy_start if idx < 10 else fy_start + 1
            label = f"{name} {yr}"
        else:
            label = name
        rows.append({
            "key": key,
            "label": label,
            "amount": entry.get("amount", ""),
            "tds": entry.get("tds", ""),
        })
    return rows


def _extract_city(address: str) -> str:
    s = (address or "").strip()
    if "karaikal" in s.lower():
        return "Karaikal"
    parts = [p.strip() for p in s.split(",") if p.strip()]
    return parts[-1] if parts else ""


def serialize_employee_declaration(
    employee: Employee,
    form_id: str,
    academic_year: str = "",
    financial_year: str = "",
    as_of_date: date | None = None,
    include_sensitive: bool = True,
) -> dict:
    if form_id not in ALLOWED_FORMS:
        raise ValueError(f"Unsupported form_id: {form_id}")

    ref_date = as_of_date or date.today()
    inst = InstitutionSettings.get_solo()
    profile = getattr(employee, "declaration_profile", None)

    age = compute_age(employee.date_of_birth, ref_date)
    vmch_service = calculate_employee_experience(
        employee.date_of_joining,
        employment_end_date=employee.employment_end_date,
        employment_status=employee.employment_status,
        as_of=ref_date,
    )

    # Qualifications grouped by degree_type
    qual_rows: dict[str, list[dict]] = {"mbbs": [], "md_ms": [], "dm_mch": [], "phd": []}
    qual_single: dict[str, dict] = {}
    for q in employee.qualifications.all():
        item = {
            "subject": q.subject,
            "year": q.year,
            "college": q.college,
            "reg_no": q.reg_no,
            "reg_date": q.reg_date.isoformat() if q.reg_date else "",
            "council": q.council,
        }
        qual_rows.setdefault(q.degree_type, []).append(item)
        if q.degree_type not in qual_single:
            qual_single[q.degree_type] = item

    # Experience periods grouped by role_key + non-overlapping total teaching experience
    exp_rows: dict[str, list[dict]] = {}
    teaching_intervals: list[tuple[date, date]] = []
    all_prev_intervals: list[tuple[date, date]] = []
    role_intervals: dict[str, list[tuple[date, date]]] = {}
    defence_rows: dict[str, dict] = {}
    for p in employee.experience_periods.all():
        end_d = ref_date if p.is_ongoing else p.to_date
        y, m = (0, 0)
        if p.from_date and end_d and end_d >= p.from_date:
            calc = calculate_employee_experience(p.from_date, as_of=end_d)
            y, m = calc["years"], calc["months"]
            all_prev_intervals.append((p.from_date, end_d))
            if p.role_key in ("jr", "jr1", "jr2", "jr3", "sr", "tutor", "asst_prof", "assoc_prof", "professor"):
                teaching_intervals.append((p.from_date, end_d))
                role_intervals.setdefault(p.role_key, []).append((p.from_date, end_d))
        row_dict = {
            "department": p.department,
            "institution": p.institution,
            "from": p.from_date.isoformat() if p.from_date else "",
            "to": p.to_date.isoformat() if p.to_date else "",
            "is_ongoing": p.is_ongoing,
            "years": y if (p.from_date and end_d) else "",
            "months": m if (p.from_date and end_d) else "",
        }
        if p.role_key in ("graded", "classified", "advisor"):
            defence_rows[p.role_key] = row_dict
        else:
            exp_rows.setdefault(p.role_key, []).append(row_dict)

    tot_teach_y, tot_teach_m = _duration_from_intervals(teaching_intervals)
    prev_y, prev_m = _duration_from_intervals(all_prev_intervals)
    prof_intervals = list(all_prev_intervals)
    if employee.date_of_joining:
        vmch_end = ref_date
        if employee.employment_status in ("Inactive", "Resigned", "Retired", "Archived") and employee.employment_end_date:
            vmch_end = min(ref_date, employee.employment_end_date)
        if vmch_end >= employee.date_of_joining:
            prof_intervals.append((employee.date_of_joining, vmch_end))
    tot_prof_y, tot_prof_m = _duration_from_intervals(prof_intervals)
    designation_wise_teaching = {
        rk: f"{ry} years, {rm} months"
        for rk, (ry, rm) in ((k, _duration_from_intervals(ivs)) for k, ivs in role_intervals.items())
    }

    inspections = [
        {"designation": r.designation, "subject": r.subject, "college": r.college, "dates": r.dates}
        for r in employee.inspection_records.all()
    ]
    sessions = [
        {"date": r.session_date.isoformat() if r.session_date else "", "type": r.session_type, "topic": r.topic}
        for r in employee.teaching_sessions.all()
    ]

    salary_obj = (
        employee.salary_years.filter(financial_year=financial_year).first()
        if financial_year
        else employee.salary_years.first()
    )
    eff_fy = financial_year or (salary_obj.financial_year if salary_obj else "")
    eff_ay = (salary_obj.assessment_year if salary_obj else "") or ""
    if not eff_ay and re.match(r"^(\d{4})-(\d{2})$", eff_fy):
        y1 = int(eff_fy[:4])
        eff_ay = f"{y1 + 1}-{str(y1 + 2)[-2:]}"

    salary_dict = (salary_obj.monthly_data if (salary_obj and include_sensitive) else {}) or {}
    salary_month_rows = _build_salary_month_rows(eff_fy, salary_dict)

    pan_val = (profile.pan if (profile and include_sensitive) else "")
    aadhaar_val = (profile.aadhaar if (profile and include_sensitive) else "")

    payload = {
        "full_name": employee.full_name,
        "salutation_name": re.sub(r"^\s*dr\.?\s+", "", employee.full_name or "", flags=re.IGNORECASE).strip() or employee.full_name,
        "dob": employee.date_of_birth.isoformat() if employee.date_of_birth else "",
        "age": age,
        "department": employee.department.name if employee.department else "",
        "designation": employee.designation.title if employee.designation else "",
        "college_name": inst.institution_name,
        "city": _extract_city(inst.address),
        "photo_data_uri": _load_validated_photo_data_uri(profile) if include_sensitive else "",
        "present_address": (profile.present_address if profile else "") or employee.address,
        "permanent_address": (profile.permanent_address if profile else "") or employee.address,
        "alternative_address": profile.alternative_address if profile else "",
        "hostel_room": profile.hostel_room if profile else "",
        "mobile": employee.contact_number,
        "email": employee.email,
        "office_phone": profile.office_phone if profile else "",
        "home_phone": profile.home_phone if profile else "",
        "pan": pan_val,
        "aadhaar": aadhaar_val,
        "residence_proof_verified": profile.residence_proof_verified if profile else None,
        "appointment_type": profile.appointment_type if profile else "",
        "time_type": profile.time_type if profile else "",
        "joining_date": employee.date_of_joining.isoformat() if employee.date_of_joining else "",
        "work_from": profile.work_from if profile else "",
        "work_to": profile.work_to if profile else "",
        "appointment_order_attached": profile.appointment_order_attached if profile else None,
        "joining_report_verified": profile.joining_report_verified if profile else None,
        "private_practice_type": profile.private_practice_type if profile else "",
        "private_practice": {
            "place": profile.private_practice_place if profile else "",
            "city": profile.private_practice_city if profile else "",
            "state": profile.private_practice_state if profile else "",
            "from": profile.private_practice_from if profile else "",
            "to": profile.private_practice_to if profile else "",
        },
        "retired_govt": profile.retired_govt if profile else None,
        "retired_designation": profile.retired_designation if profile else "",
        "last_assessment": {
            "date": profile.last_assessment_date.isoformat() if (profile and profile.last_assessment_date) else "",
            "level": profile.last_assessment_level if profile else "",
            "college": profile.last_assessment_college if profile else "",
            "same_college": profile.last_assessment_same_college if profile else None,
            "same_designation": profile.last_assessment_same_designation if profile else None,
        },
        "met": {
            "attended": profile.met_attended if profile else None,
            "regional_centre": profile.met_regional_centre if profile else None,
            "observership": profile.met_observership if profile else None,
            "observer": profile.met_observer if profile else "",
        },
        "qualifications": qual_single,
        "qualification_rows": qual_rows,
        "experience_rows": exp_rows,
        "defence": defence_rows,
        "total_teaching_experience": f"{tot_teach_y} years, {tot_teach_m} months",
        "previous_experience": f"{prev_y} years, {prev_m} months",
        "total_professional_experience": f"{tot_prof_y} years, {tot_prof_m} months",
        "designation_wise_teaching": designation_wise_teaching,
        "vmch_service": vmch_service["display"],
        "other_inspections": inspections,
        "teaching_sessions": sessions,
        "previous_employment": {
            "institution": profile.prev_institution if profile else "",
            "designation": profile.prev_designation if profile else "",
            "relieved_date": profile.prev_relieved_date.isoformat() if (profile and profile.prev_relieved_date) else "",
            "reason": profile.prev_reason if profile else "",
            "relieving_order_verified": profile.prev_relieving_order_verified if profile else None,
        },
        "publications": {
            "international": profile.pub_international if profile else None,
            "national": profile.pub_national if profile else None,
            "state": profile.pub_state if profile else None,
            "books": profile.pub_books if profile else None,
            "chapters": profile.pub_chapters if profile else None,
            "asst_prof": profile.pub_asst_prof if profile else None,
            "assoc_prof": profile.pub_assoc_prof if profile else None,
            "professor": profile.pub_professor if profile else None,
        },
        "oral": {
            "zonal": profile.oral_zonal if profile else None,
            "state": profile.oral_state if profile else None,
            "national": profile.oral_national if profile else None,
            "international": profile.oral_international if profile else None,
        },
        "posters": profile.posters if profile else "",
        "awards": profile.awards if profile else "",
        "other_info": profile.other_info if profile else "",
        "financial_year": eff_fy,
        "assessment_year": eff_ay,
        "form16_fy": salary_obj.form16_fy if salary_obj else eff_fy,
        "form16_ay": salary_obj.form16_ay if salary_obj else eff_ay,
        "salary_month_rows": salary_month_rows,
        "academic_year": academic_year,
        "submission_date": ref_date.isoformat(),
        "documents": (profile.documents_checklist if profile else {}) or {},
    }

    # Completeness calculation
    required_checks = [
        ("full_name", "Full Name", bool(payload["full_name"])),
        ("department", "Department", bool(payload["department"])),
        ("designation", "Designation", bool(payload["designation"])),
        ("dob", "Date of Birth", bool(payload["dob"])),
        ("mobile", "Mobile Number", bool(payload["mobile"])),
        ("email", "Email Address", bool(payload["email"])),
        ("present_address", "Present Address", bool(payload["present_address"])),
        ("joining_date", "Date of Joining", bool(payload["joining_date"])),
        ("pan", "PAN Card Number", bool(pan_val)),
        ("aadhaar", "Aadhaar Card Number", bool(aadhaar_val)),
        ("mbbs", "MBBS Qualification", bool(qual_rows.get("mbbs"))),
    ]
    if form_id in ("faculty", "faculty_sr_tutor"):
        required_checks.append(("appointment_type", "Appointment Type", bool(payload["appointment_type"])))
        required_checks.append(("academic_year", "Academic Year", bool(academic_year)))
    if form_id == "faculty_sr_tutor":
        required_checks.append(("time_type", "Full time / Part time", bool(payload["time_type"])))
        required_checks.append(("financial_year", "Financial Year", bool(eff_fy)))
    if form_id == "resident_sr":
        required_checks.append(("academic_year", "Academic Year", bool(academic_year)))

    optional_checks = [
        ("photo", "Passport Photo", bool(profile and profile.photo)),
        ("joining_report_verified", "Joining Report Verified", payload["joining_report_verified"] is not None),
        ("residence_proof_verified", "Residence Proof Verified", payload["residence_proof_verified"] is not None),
        ("met", "MET Workshop Details", payload["met"]["attended"] is not None),
        ("experience", "Teaching / Residency Experience Rows", bool(employee.experience_periods.exists())),
    ]

    missing_required = [{"key": k, "label": lbl} for k, lbl, ok in required_checks if not ok]
    missing_optional = [{"key": k, "label": lbl} for k, lbl, ok in optional_checks if not ok]
    total_req = len(required_checks)
    filled_req = total_req - len(missing_required)
    pct = round((filled_req / total_req) * 100) if total_req else 100

    return {
        "context": payload,
        "completeness": {
            "is_complete": len(missing_required) == 0,
            "percentage": pct,
            "filled_required": filled_req,
            "total_required": total_req,
            "missing_required": missing_required,
            "missing_optional": missing_optional,
            "vmch_service": vmch_service["display"],
            "total_teaching_experience": payload["total_teaching_experience"],
        },
    }


def render_declaration_pdf(
    employee: Employee,
    form_id: str,
    academic_year: str = "",
    financial_year: str = "",
    as_of_date: date | None = None,
    draft_mode: bool = True,
) -> bytes:
    if form_id not in ALLOWED_FORMS:
        raise ValueError(f"Unsupported form_id: {form_id}")

    DeclarationTemplateConfig.ensure_defaults()
    tpl_cfg = DeclarationTemplateConfig.objects.get(form_id=form_id)

    serialized = serialize_employee_declaration(
        employee=employee,
        form_id=form_id,
        academic_year=academic_year,
        financial_year=financial_year,
        as_of_date=as_of_date,
        include_sensitive=True,
    )
    if not draft_mode:
        if not tpl_cfg.is_approved:
            raise PermissionError(
                f"Template '{tpl_cfg.title}' is not institutionally approved for final printing. Use Draft mode or approve the template in Settings."
            )
        if not serialized["completeness"]["is_complete"]:
            missing = ", ".join(m["label"] for m in serialized["completeness"]["missing_required"])
            raise ValueError(f"Cannot render official final PDF; missing required fields: {missing}")

    html = _JINJA_ENV.get_template(f"{form_id}.html").render(
        e=serialized["context"],
        draft_mode=draft_mode or (not tpl_cfg.is_approved),
    )

    with _RENDER_SEMAPHORE:
        return HTML(string=html, url_fetcher=_safe_url_fetcher).write_pdf()


def combine_pdfs(pdf_bytes_list: list[bytes]) -> bytes:
    writer = PdfWriter()
    for raw in pdf_bytes_list:
        reader = PdfReader(io.BytesIO(raw))
        for page in reader.pages:
            writer.add_page(page)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
